"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Modal, Select, Tag, Tooltip, message } from "antd";
import { CopyOutlined } from "@ant-design/icons";
import ResourceTable, { fmtDate, errMsg, UserLink } from "../_components/ResourceTable";
import {
  adminGetAuditLogs,
  adminGetAuditLogActionTypes,
  adminUpdateAuditLogStatus,
} from "@/app/Api";

const STATUS = {
  pending: { label: "Chờ xử lý", color: "orange" },
  updated: { label: "Đã cập nhật", color: "blue" },
  resolved: { label: "Đã sửa", color: "green" },
};

// Names for the action types the API writes (see RecordAuditLog in the API).
// One it has no name for is shown as stored, e.g. POST_ADMIN_USERS_BAN.
const ACTIONS = {
  UPDATE_PROFILE: "Sửa hồ sơ",
  EDIT_POST: "Sửa bài viết",
  REPORT_BUG: "Báo lỗi",
  ADMIN_RESET_PASSWORD: "Admin đặt lại mật khẩu",
  ADMIN_RESET_TWO_FACTOR: "Admin tắt xác thực hai lớp",
  LOGIN: "Đăng nhập",
  LOGIN_FAILED: "Đăng nhập thất bại",
  LOGIN_SOCIAL: "Đăng nhập Google/Facebook/Apple",
  LOGIN_SOCIAL_FAILED: "Đăng nhập mạng xã hội thất bại",
  LOGIN_PASSKEY: "Đăng nhập bằng passkey",
  LOGIN_PASSKEY_FAILED: "Đăng nhập passkey thất bại",
  LOGIN_TWO_FACTOR: "Qua xác thực hai lớp",
  LOGIN_TWO_FACTOR_FAILED: "Sai mã xác thực hai lớp",
  LOGIN_APPROVAL_REQUEST: "Yêu cầu xác nhận đăng nhập",
  LOGIN_WEB_HANDOFF: "Đăng nhập web từ ứng dụng",
  LOGOUT: "Đăng xuất",
  REGISTER: "Đăng ký",
  CHANGE_PASSWORD: "Đổi mật khẩu",
  REQUEST_PASSWORD_RESET: "Yêu cầu đặt lại mật khẩu",
  RESET_PASSWORD: "Đặt lại mật khẩu",
  DELETE_ACCOUNT: "Xóa tài khoản",
  CREATE_POST: "Đăng bài",
  DELETE_POST: "Xóa bài",
  ARCHIVE_POST: "Lưu trữ bài",
  UNARCHIVE_POST: "Bỏ lưu trữ bài",
  VOTE_POST: "Thích/không thích bài",
  UNVOTE_POST: "Bỏ đánh giá bài",
  CREATE_COMMENT: "Bình luận",
  EDIT_COMMENT: "Sửa bình luận",
  DELETE_COMMENT: "Xóa bình luận",
  VOTE_COMMENT: "Thích/không thích bình luận",
  UNVOTE_COMMENT: "Bỏ đánh giá bình luận",
  SAVE_POST: "Lưu bài",
  UNSAVE_POST: "Bỏ lưu bài",
  HIDE_POST: "Ẩn bài",
  UNHIDE_POST: "Bỏ ẩn bài",
  FOLLOW_USER: "Theo dõi",
  UNFOLLOW_USER: "Bỏ theo dõi",
  BLOCK_USER: "Chặn",
  UNBLOCK_USER: "Bỏ chặn",
  UPDATE_AVATAR: "Đổi ảnh đại diện",
  UPDATE_COVER: "Đổi ảnh bìa",
  CREATE_STORY: "Đăng tin",
  DELETE_STORY: "Xóa tin",
  REACT_STORY: "Thả cảm xúc tin",
  UNREACT_STORY: "Bỏ cảm xúc tin",
  REPLY_STORY: "Trả lời tin",
  SETUP_TWO_FACTOR: "Thiết lập xác thực hai lớp",
  ENABLE_TWO_FACTOR: "Bật xác thực hai lớp",
  DISABLE_TWO_FACTOR: "Tắt xác thực hai lớp",
  REGENERATE_RECOVERY_CODES: "Tạo mã khôi phục mới",
  ANSWER_LOGIN_APPROVAL: "Trả lời yêu cầu đăng nhập",
  SET_TWO_FACTOR_SOCIAL_LOGIN: "Đổi tùy chọn 2FA khi đăng nhập mạng xã hội",
  FORGET_TRUSTED_DEVICES: "Xóa thiết bị tin cậy",
  ADD_PASSKEY: "Thêm passkey",
  REMOVE_PASSKEY: "Xóa passkey",
  LOGOUT_DEVICE: "Đăng xuất một thiết bị",
  LOGOUT_OTHER_DEVICES: "Đăng xuất các thiết bị khác",
  GIFT_POINTS: "Tặng điểm",
  DAILY_CHECKIN: "Điểm danh",
  REQUEST_DEPOSIT: "Yêu cầu nạp",
  REQUEST_WITHDRAWAL: "Yêu cầu rút",
  CREATE_ORDER: "Đặt hàng",
  CANCEL_ORDER: "Hủy đơn",
  CREATE_STUDY_MATERIAL: "Đăng tài liệu",
  PURCHASE_STUDY_MATERIAL: "Mua tài liệu",
  RATE_STUDY_MATERIAL: "Đánh giá tài liệu",
  SUBMIT_STUDENT_VERIFICATION: "Gửi xác minh học sinh",
  UPDATE_NOTIFICATION_SETTINGS: "Đổi cài đặt thông báo",
  SUBMIT_CONFESSION: "Gửi confession",
  ADMIN_CHANGE_APP_ICON: "Thay đổi biểu tượng ứng dụng (App Icon)",
  ADMIN_FORCE_OTA_UPDATE: "Bắt buộc nâng cấp ứng dụng (Force OTA)",
  ADMIN_UPDATE_CONFESSION_SETTINGS: "Cập nhật cài đặt footer Confession Facebook",
  ADMIN_RESET_CONFESSION_SETTINGS: "Khôi phục cài đặt footer Confession Facebook",
};

const TARGETS = { profile: "Hồ sơ", topic: "Bài viết", account: "Tài khoản", system_config: "Cấu hình hệ thống" };
const PLATFORM_LABEL = { web: "Web", ios: "iOS", android: "Android" };

const actionLabel = (type) => ACTIONS[type] || type;

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

function AuditDeviceSummary({ log }) {
  const client = log?.client_meta?.client;
  const server = log?.client_meta?.server;
  const country = server?.cf_ipcountry;
  const clientId = client?.client_id || server?.client_headers?.client_id;
  const fingerprint = client?.fingerprint || server?.client_headers?.fingerprint;
  const deviceText = log?.device_info || log?.user_agent || null;

  if (!log?.platform && !log?.ip_address && !deviceText && !clientId && !fingerprint) {
    return <span className="text-gray-400">-</span>;
  }

  return (
    <div className="flex max-w-[260px] flex-col gap-0.5 text-xs">
      <div className="flex flex-wrap items-center gap-1">
        {log?.platform && (
          <Tag className="mr-0 text-[11px]">
            {PLATFORM_LABEL[log.platform] || log.platform}
          </Tag>
        )}
        {fingerprint && (
          <Tag className="mr-0 font-mono text-[10px]" color="geekblue">
            FP:{String(fingerprint).slice(0, 8)}
          </Tag>
        )}
        {clientId && (
          <Tag className="mr-0 font-mono text-[10px]">
            CID:{String(clientId).slice(0, 8)}
          </Tag>
        )}
      </div>
      {log?.ip_address && (
        <div className="truncate font-mono text-[11px] text-gray-600 dark:text-gray-300" title={log.ip_address}>
          IP: {log.ip_address}
          {country ? ` (${country})` : ""}
        </div>
      )}
      {deviceText && (
        <Tooltip title={deviceText}>
          <div className="truncate text-[11px] text-gray-500 dark:text-gray-400">
            {deviceText}
          </div>
        </Tooltip>
      )}
      {log?.user_agent && log?.device_info && (
        <Tooltip title={log.user_agent}>
          <div className="truncate font-mono text-[10px] text-gray-400 dark:text-gray-500">
            UA: {log.user_agent}
          </div>
        </Tooltip>
      )}
    </div>
  );
}

function show(value) {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

/**
 * Admin: the audit log - who changed what, with the data before and after.
 * Read-only: entries can't be edited or deleted here (a log that can be
 * changed proves nothing); only the status of an entry can be set.
 */
export default function AdminAuditLogsPage() {
  const tableRef = useRef();
  const [detail, setDetail] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [actionTypes, setActionTypes] = useState(Object.keys(ACTIONS));

  // The filter lists every type that is really in the log, plus the known ones.
  useEffect(() => {
    adminGetAuditLogActionTypes()
      .then((res) => {
        const found = res.data?.action_types || [];
        setActionTypes((current) => [...new Set([...current, ...found])]);
      })
      .catch(() => {});
  }, []);

  const setStatus = async (row, status) => {
    if (status === row.status) return;
    setSavingId(row.id);
    try {
      const res = await adminUpdateAuditLogStatus(row.id, { status });
      message.success(res.data?.message || "Đã cập nhật trạng thái.");
      tableRef.current?.reload();
    } catch (err) {
      message.error(errMsg(err, "Không cập nhật được trạng thái"));
    } finally {
      setSavingId(null);
    }
  };

  const columns = [
    { title: "ID", dataIndex: "id", width: 70 },
    { title: "Thời gian", dataIndex: "created_at", render: fmtDate },
    {
      title: "Người dùng",
      key: "user",
      render: (_, log) =>
        log.user ? <UserLink user={log.user} userId={log.user.id} /> : <span className="text-gray-400">Đã xóa</span>,
    },
    {
      title: "Hành động",
      key: "action",
      render: (_, log) => (
        <div>
          <div className="font-medium">{actionLabel(log.action_type)}</div>
          {log.target_type && (
            <div className="text-xs text-gray-500 dark:text-gray-400">
              {TARGETS[log.target_type] || log.target_type} #{log.target_id}
            </div>
          )}
        </div>
      ),
    },
    {
      title: "Người thực hiện",
      key: "actor",
      // Empty when the user changed their own data.
      render: (_, log) =>
        log.actor ? <UserLink user={log.actor} userId={log.actor.id} /> : <span className="text-gray-400">Chính chủ</span>,
    },
    {
      title: "Thay đổi",
      key: "fields",
      render: (_, log) => {
        const fields = Object.keys(log.new_data || log.old_data || {});
        return fields.length ? (
          <span className="text-xs">{fields.join(", ")}</span>
        ) : (
          <span className="text-gray-400">-</span>
        );
      },
    },
    {
      title: "Thiết bị / IP",
      key: "device_info",
      width: 260,
      render: (_, log) => (
        <button type="button" className="text-left" onClick={() => setDetail(log)}>
          <AuditDeviceSummary log={log} />
        </button>
      ),
    },
    {
      title: "Trạng thái",
      key: "status",
      render: (_, log) => (
        <Select
          size="small"
          value={log.status}
          loading={savingId === log.id}
          disabled={savingId !== null}
          onChange={(status) => setStatus(log, status)}
          style={{ width: 130 }}
          options={Object.entries(STATUS).map(([value, s]) => ({
            value,
            label: <Tag color={s.color}>{s.label}</Tag>,
          }))}
        />
      ),
    },
    {
      title: "",
      key: "actions",
      fixed: "right",
      render: (_, log) => (
        <Button size="small" onClick={() => setDetail(log)}>
          Chi tiết
        </Button>
      ),
    },
  ];

  const changedFields = detail
    ? [...new Set([...Object.keys(detail.old_data || {}), ...Object.keys(detail.new_data || {})])]
    : [];

  return (
    <>
      <ResourceTable
        ref={tableRef}
        title="Nhật ký thay đổi"
        fetcher={adminGetAuditLogs}
        columns={columns}
        filters={[
          { key: "search", type: "search", placeholder: "Username, ID, IP, User-Agent, thiết bị, fingerprint..." },
          {
            key: "action_type",
            type: "select",
            placeholder: "Hành động",
            options: actionTypes.map((value) => ({ value, label: actionLabel(value) })),
          },
          {
            key: "platform",
            type: "select",
            placeholder: "Nền tảng",
            options: Object.entries(PLATFORM_LABEL).map(([value, label]) => ({ value, label })),
          },
          {
            key: "status",
            type: "select",
            placeholder: "Trạng thái",
            options: Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })),
          },
        ]}
      />
      <Modal
        title={detail ? `${actionLabel(detail.action_type)} · #${detail.id}` : ""}
        open={!!detail}
        footer={null}
        width={760}
        onCancel={() => setDetail(null)}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <p className="text-gray-500 dark:text-gray-400">
              {fmtDate(detail.created_at)}
              {detail.user?.username ? ` · @${detail.user.username}` : ""}
              {detail.actor?.username ? ` · thực hiện bởi @${detail.actor.username}` : ""}
              {detail.target_type ? ` · ${TARGETS[detail.target_type] || detail.target_type} #${detail.target_id}` : ""}
            </p>
            {(detail.ip_address || detail.user_agent || detail.device_info || detail.platform || detail.client_meta) && (
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs dark:border-neutral-600 dark:bg-neutral-800">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-700 dark:text-gray-200">
                    Thiết bị &amp; Log (IP, User-Agent, Metadata)
                  </span>
                  <Button
                    size="small"
                    icon={<CopyOutlined />}
                    onClick={async () => {
                      try {
                        await copyTextToClipboard(
                          JSON.stringify(
                            {
                              id: detail.id,
                              action_type: detail.action_type,
                              user: detail.user ?? null,
                              actor: detail.actor ?? null,
                              platform: detail.platform ?? null,
                              ip_address: detail.ip_address ?? null,
                              device_info: detail.device_info ?? null,
                              user_agent: detail.user_agent ?? null,
                              client_meta: detail.client_meta ?? null,
                            },
                            null,
                            2
                          )
                        );
                        message.success("Đã copy toàn bộ log thiết bị!");
                      } catch {
                        message.error("Không thể copy tự động.");
                      }
                    }}
                  >
                    Copy log
                  </Button>
                </div>
                <div className="flex flex-col gap-1 text-gray-600 dark:text-gray-300">
                  <div>
                    <span className="font-medium">Tài khoản đăng nhập: </span>
                    {detail.user || detail.client_meta?.auth ? (
                      <>
                        {detail.user ? (
                          <UserLink user={detail.user} userId={detail.user.id} />
                        ) : (
                          <span>@{detail.client_meta.auth.username || "?"}</span>
                        )}
                        {(detail.user?.profile_name || detail.client_meta?.auth?.profile_name)
                          ? ` (${detail.user?.profile_name || detail.client_meta?.auth?.profile_name})`
                          : ""}
                        {detail.client_meta?.auth?.class_name ? ` · Lớp ${detail.client_meta.auth.class_name}` : ""}
                        {(detail.user?.id || detail.client_meta?.auth?.user_id)
                          ? ` · ID #${detail.user?.id || detail.client_meta?.auth?.user_id}`
                          : ""}
                        {(detail.user?.email || detail.client_meta?.auth?.email)
                          ? ` · ${detail.user?.email || detail.client_meta?.auth?.email}`
                          : ""}
                        {detail.client_meta?.auth?.role ? ` · ${detail.client_meta.auth.role}` : ""}
                        {detail.client_meta?.auth?.login_method ? ` · qua ${detail.client_meta.auth.login_method}` : ""}
                      </>
                    ) : (
                      <span className="text-gray-400">Khách (chưa đăng nhập)</span>
                    )}
                  </div>
                  <div>
                    <span className="font-medium">Nền tảng: </span>
                    {PLATFORM_LABEL[detail.platform] || detail.platform || "-"}
                    {detail.client_meta?.server?.cf_ipcountry ? ` · ${detail.client_meta.server.cf_ipcountry}` : ""}
                    {detail.client_meta?.server?.cf_ipcity ? ` (${detail.client_meta.server.cf_ipcity})` : ""}
                    {detail.client_meta?.server?.cf_asn ? ` · ASN ${detail.client_meta.server.cf_asn}` : ""}
                  </div>
                  <div>
                    <span className="font-medium">Địa chỉ IP: </span>
                    <span className="font-mono break-all">{detail.ip_address || "-"}</span>
                  </div>
                  {(detail.client_meta?.client?.client_id || detail.client_meta?.server?.client_headers?.client_id) && (
                    <div>
                      <span className="font-medium">Client ID: </span>
                      <span className="font-mono break-all">
                        {detail.client_meta?.client?.client_id || detail.client_meta?.server?.client_headers?.client_id}
                      </span>
                    </div>
                  )}
                  {(detail.client_meta?.client?.fingerprint || detail.client_meta?.server?.client_headers?.fingerprint) && (
                    <div>
                      <span className="font-medium">Device Fingerprint: </span>
                      <span className="font-mono">
                        {detail.client_meta?.client?.fingerprint || detail.client_meta?.server?.client_headers?.fingerprint}
                      </span>
                    </div>
                  )}
                  {detail.device_info && (
                    <div className="break-all">
                      <span className="font-medium">Thiết bị: </span>
                      {detail.device_info}
                    </div>
                  )}
                  {detail.client_meta?.client?.webgl?.unmasked_renderer && (
                    <div className="break-all">
                      <span className="font-medium">GPU / Phần cứng: </span>
                      {detail.client_meta.client.webgl.unmasked_renderer}
                      {detail.client_meta.client.hardware_concurrency
                        ? ` · ${detail.client_meta.client.hardware_concurrency} CPU`
                        : ""}
                      {detail.client_meta.client.device_memory
                        ? ` · ${detail.client_meta.client.device_memory}GB RAM`
                        : ""}
                      {detail.client_meta.client.timezone ? ` · ${detail.client_meta.client.timezone}` : ""}
                    </div>
                  )}
                  {Array.isArray(detail.client_meta?.client?.account_hints?.saved_accounts) &&
                    detail.client_meta.client.account_hints.saved_accounts.length > 0 && (
                      <div className="break-all">
                        <span className="font-medium">Tài khoản từng lưu trên thiết bị: </span>
                        {detail.client_meta.client.account_hints.saved_accounts
                          .map((a) => `${a.username ? `@${a.username}` : "?"} (#${a.id ?? "?"})`)
                          .join(", ")}
                      </div>
                    )}
                  {detail.user_agent && (
                    <div className="break-all font-mono text-[11px]">
                      <span className="font-sans font-medium">User-Agent: </span>
                      {detail.user_agent}
                    </div>
                  )}
                  {detail.client_meta && (
                    <details className="mt-1">
                      <summary className="cursor-pointer font-medium text-primary-600 dark:text-[#6bcf60]">
                        Xem toàn bộ metadata chi tiết (client &amp; server headers)
                      </summary>
                      <pre className="mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-gray-200 bg-white p-2 font-mono text-[11px] text-gray-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-gray-200">
                        {JSON.stringify(detail.client_meta, null, 2)}
                      </pre>
                    </details>
                  )}
                </div>
              </div>
            )}
            {changedFields.length === 0 ? (
              <p className="text-gray-500 dark:text-gray-400">Hành động này không kèm dữ liệu thay đổi.</p>
            ) : (
              changedFields.map((field) => (
                <div key={field} className="rounded-lg border border-gray-200 dark:border-neutral-600">
                  <div className="border-b border-gray-200 px-3 py-1.5 font-medium dark:border-neutral-600">
                    {field}
                  </div>
                  <div className="grid grid-cols-1 gap-px bg-gray-200 dark:bg-neutral-600 sm:grid-cols-2">
                    {[
                      ["Trước", detail.old_data?.[field]],
                      ["Sau", detail.new_data?.[field]],
                    ].map(([label, value]) => (
                      <div key={label} className="bg-white p-3 dark:bg-neutral-800">
                        <div className="mb-1 text-xs text-gray-500 dark:text-gray-400">{label}</div>
                        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans text-sm text-gray-900 dark:text-white">
                          {show(value)}
                        </pre>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
