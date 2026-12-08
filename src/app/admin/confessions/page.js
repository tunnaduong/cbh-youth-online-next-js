"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Image,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Statistic,
  Tag,
  Tooltip,
  message,
} from "antd";
import {
  CheckOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DownloadOutlined,
  ExclamationCircleOutlined,
  ExportOutlined,
  FacebookOutlined,
  SendOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import ResourceTable, { UserLink, fmtDate, errMsg } from "../_components/ResourceTable";
import {
  adminApproveConfession,
  adminDeleteConfession,
  adminGetConfessions,
  adminGetConfessionStats,
  adminMarkConfessionPosted,
  adminPublishBatchConfessionsToFacebook,
  adminPublishConfessionToFacebook,
  adminUpdateConfession,
} from "@/app/Api";
import { toApiStorageUrl } from "@/utils/imageUpload";
import {
  CATEGORY_MAP,
  CONFESSION_CATEGORIES,
  CONFESSION_STATUSES,
  FACEBOOK_PAGE_URL,
  formatCfsTag,
  formatConfessionBatchForFacebook,
  formatConfessionForFacebook,
} from "@/data/confessions";

const STATUS_OPTIONS = Object.entries(CONFESSION_STATUSES).map(([value, meta]) => ({
  value,
  label: meta.label,
}));

const CATEGORY_OPTIONS = CONFESSION_CATEGORIES.map((c) => ({
  value: c.value,
  label: c.label,
}));

const PLATFORM_LABEL = { web: "Web", ios: "iOS", android: "Android" };

function ConfessionDeviceSummary({ item }) {
  const client = item?.client_meta?.client;
  const server = item?.client_meta?.server;
  const country = server?.cf_ipcountry;
  const clientId = client?.client_id || server?.client_headers?.client_id;
  const fingerprint = client?.fingerprint || server?.client_headers?.fingerprint;
  const savedAccounts = client?.account_hints?.saved_accounts;
  const deviceText = item?.device_info || item?.user_agent || null;
  const hasUser = Boolean(item?.user_id || item?.user);
  const profileName = item?.user?.profile?.profile_name || item?.client_meta?.auth?.profile_name;
  const editBehavior = client?.edit_behavior;

  return (
    <div className="flex max-w-[260px] flex-col gap-0.5 text-xs">
      <div className="flex flex-wrap items-center gap-1">
        <Tag className="mr-0 text-[11px]">{PLATFORM_LABEL[item?.platform] || item?.platform || "-"}</Tag>
        {hasUser ? (
          <span className="inline-flex items-center gap-1 font-medium text-blue-600 dark:text-blue-400">
            <UserLink user={item.user} userId={item.user_id} />
            {profileName ? <span className="text-[11px] font-normal text-gray-500 dark:text-gray-400">({profileName})</span> : null}
          </span>
        ) : (
          <>
            <span className="text-gray-400 dark:text-gray-500">Khách</span>
            {Array.isArray(savedAccounts) && savedAccounts.length > 0 && (
              <Tag color="orange" className="mr-0 text-[10px]">
                Có TK lưu
              </Tag>
            )}
          </>
        )}
        {fingerprint && (
          <Tag color="geekblue" className="mr-0 font-mono text-[10px]">
            FP:{String(fingerprint).slice(0, 8)}
          </Tag>
        )}
        {clientId && (
          <Tag className="mr-0 font-mono text-[10px]">
            CID:{String(clientId).slice(0, 8)}
          </Tag>
        )}
        {typeof editBehavior?.edit_duration_ms === "number" && (
          <Tag className="mr-0 text-[10px]" title="Thời gian soạn thực tế">
            ⏱{(editBehavior.edit_duration_ms / 1000).toFixed(0)}s
          </Tag>
        )}
        {editBehavior?.content_paste_events > 0 && (
          <Tag color="volcano" className="mr-0 text-[10px]" title="Số lần dán (paste) nội dung">
            Dán x{editBehavior.content_paste_events}
          </Tag>
        )}
      </div>
      {item?.ip_address && (
        <div className="truncate font-mono text-[11px] text-gray-600 dark:text-gray-300" title={item.ip_address}>
          IP: {item.ip_address}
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
      {item?.user_agent && item?.device_info && (
        <Tooltip title={item.user_agent}>
          <div className="truncate font-mono text-[10px] text-gray-400 dark:text-gray-500">
            UA: {item.user_agent}
          </div>
        </Tooltip>
      )}
    </div>
  );
}

function resolveImageUrl(url) {
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  return toApiStorageUrl(url);
}

function getSchedulePresets() {
  const now = dayjs();
  const tonight = now.hour() < 20
    ? now.hour(20).minute(0).second(0)
    : now.add(1, "day").hour(20).minute(0).second(0);
  const tomorrowMorning = now.add(1, "day").hour(8).minute(0).second(0);
  // Next Sunday at 20:00 (matches the classic weekly Sunday confession batch).
  const daysUntilSunday = (7 - now.day()) % 7;
  let sunday = now.add(daysUntilSunday, "day").hour(20).minute(0).second(0);
  if (!sunday.isAfter(now)) {
    sunday = sunday.add(7, "day");
  }

  return [
    { label: "+1 giờ", value: now.add(1, "hour").second(0) },
    { label: tonight.isSame(now, "day") ? "Tối nay 20:00" : "Tối mai 20:00", value: tonight },
    { label: "Sáng mai 08:00", value: tomorrowMorning },
    { label: "Chủ nhật 20:00", value: sunday },
  ];
}

async function copyTextToClipboard(text) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

/**
 * Approve / Schedule modal: lets admins approve and either auto-publish to
 * Facebook immediately, schedule for a future time, or approve for manual copy.
 */
function ApproveScheduleModal({
  item,
  initialMode,
  facebookConfigured,
  nextCfsNumber,
  onClose,
  onDone,
}) {
  const [mode, setMode] = useState("manual");
  const [scheduledAt, setScheduledAt] = useState(null);
  const [includeAlias, setIncludeAlias] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const presets = useMemo(() => (item ? getSchedulePresets() : []), [item]);

  useEffect(() => {
    if (!item) return;
    if (initialMode) {
      setMode(initialMode);
    } else {
      setMode(facebookConfigured ? "now" : "manual");
    }
    setScheduledAt(
      item.scheduled_at
        ? dayjs(item.scheduled_at)
        : dayjs().add(1, "hour").minute(0).second(0)
    );
    setIncludeAlias(true);
  }, [item, initialMode, facebookConfigured]);

  const handleConfirm = async () => {
    if (!item) return;
    if (mode === "schedule") {
      if (!scheduledAt || !scheduledAt.isAfter(dayjs())) {
        message.warning("Vui lòng chọn thời điểm lên lịch ở tương lai.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        publish_mode: mode,
        include_alias: includeAlias,
      };
      if (mode === "schedule") {
        payload.scheduled_at = scheduledAt.toISOString();
      }

      const res = await adminApproveConfession(item.id, payload);
      const data = res?.data;
      if (data?.publish_error) {
        message.warning(data.message || "Đã duyệt nhưng đăng Facebook thất bại.");
      } else {
        message.success(data?.message || "Đã xử lý confession!");
      }
      onDone();
      onClose();
    } catch (err) {
      const errors = err?.response?.data?.errors;
      const first = errors && Object.values(errors)[0]?.[0];
      message.error(first || errMsg(err, "Xử lý thất bại"));
    } finally {
      setSubmitting(false);
    }
  };

  const okLabel =
    mode === "now"
      ? "Duyệt & Đăng Facebook ngay"
      : mode === "schedule"
        ? "Lưu lịch đăng Facebook"
        : "Chỉ duyệt & cấp mã";

  return (
    <Modal
      open={!!item}
      title={
        item
          ? item.cfs_number
            ? `Đăng / Lên lịch ${formatCfsTag(item.cfs_number)}`
            : `Duyệt Confession #${item.id} (sẽ cấp ${formatCfsTag(nextCfsNumber || 1)})`
          : ""
      }
      onCancel={() => !submitting && onClose()}
      onOk={handleConfirm}
      okText={okLabel}
      cancelText="Hủy"
      okButtonProps={{
        loading: submitting,
        icon:
          mode === "now" ? (
            <FacebookOutlined />
          ) : mode === "schedule" ? (
            <ClockCircleOutlined />
          ) : (
            <CheckOutlined />
          ),
      }}
      width={560}
      destroyOnClose
    >
      {item && (
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm dark:border-neutral-600 dark:bg-neutral-800">
            <div className="line-clamp-4 whitespace-pre-wrap">{item.content}</div>
            {item.image_urls?.length > 0 && (
              <div className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                Đính kèm {item.image_urls.length} ảnh (sẽ tự động đăng kèm lên Facebook)
              </div>
            )}
          </div>

          {!facebookConfigured && (
            <Alert
              type="warning"
              showIcon
              message="Chưa cấu hình Facebook Page API trên máy chủ"
              description="Thêm FACEBOOK_PAGE_ID và FACEBOOK_PAGE_ACCESS_TOKEN vào .env của API để bật đăng tự động & đăng theo lịch."
            />
          )}

          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
              Chọn cách đăng lên fanpage Facebook
            </div>
            <Radio.Group
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              className="flex flex-col gap-2.5"
            >
              <Radio value="now" disabled={!facebookConfigured}>
                <span className="font-medium">Đăng ngay lên fanpage Facebook</span>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Cấp mã #CBHCFS và tự động đăng bài (kèm ảnh nếu có) lên fanpage ngay lập tức.
                </div>
              </Radio>
              <Radio value="schedule">
                <span className="font-medium">Lên lịch đăng tự động</span>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Cấp mã #CBHCFS và tự động đăng lên Facebook đúng ngày giờ đã chọn.
                </div>
              </Radio>
              <Radio value="manual">
                <span className="font-medium">Chỉ duyệt (copy đăng thủ công)</span>
                <div className="text-xs text-gray-500 dark:text-gray-400">
                  Cấp mã #CBHCFS để bạn tự copy hoặc gộp đăng nhiều bài cùng lúc.
                </div>
              </Radio>
            </Radio.Group>
          </div>

          {mode === "schedule" && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-neutral-600 dark:bg-neutral-800">
              <label className="mb-1.5 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Thời gian đăng tự động
              </label>
              <DatePicker
                showTime={{ format: "HH:mm" }}
                format="HH:mm DD/MM/YYYY"
                className="w-full"
                value={scheduledAt}
                onChange={setScheduledAt}
                disabledDate={(current) => current && current < dayjs().startOf("day")}
                placeholder="Chọn ngày & giờ đăng"
              />
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {presets.map((p) => (
                  <Button
                    key={p.label}
                    size="small"
                    onClick={() => setScheduledAt(p.value)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {item.author_alias && mode !== "manual" && (
            <Checkbox
              checked={includeAlias}
              onChange={(e) => setIncludeAlias(e.target.checked)}
            >
              Hiển thị bút danh &ldquo;{item.author_alias}&rdquo; trong bài đăng Facebook
            </Checkbox>
          )}
        </div>
      )}
    </Modal>
  );
}

function ReviewModal({
  item,
  nextCfsNumber,
  facebookConfigured,
  footerSettings,
  onClose,
  onSaved,
}) {
  const [status, setStatus] = useState("approved");
  const [category, setCategory] = useState("confession");
  const [cfsNumber, setCfsNumber] = useState(null);
  const [content, setContent] = useState("");
  const [authorAlias, setAuthorAlias] = useState("");
  const [scheduledAt, setScheduledAt] = useState(null);
  const [facebookPostUrl, setFacebookPostUrl] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [includeAlias, setIncludeAlias] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (item) {
      setStatus(item.status === "pending" ? "approved" : item.status);
      setCategory(item.category || "confession");
      setCfsNumber(item.cfs_number ?? null);
      setContent(item.content || "");
      setAuthorAlias(item.author_alias || "");
      setScheduledAt(item.scheduled_at ? dayjs(item.scheduled_at) : null);
      setFacebookPostUrl(item.facebook_post_url || "");
      setAdminNotes(item.admin_notes || "");
      setIncludeAlias(true);
    }
  }, [item]);

  const editBehavior = item?.client_meta?.client?.edit_behavior || null;

  const previewText = useMemo(() => {
    if (!item) return "";
    return formatConfessionForFacebook(
      {
        ...item,
        cfs_number: cfsNumber || item.cfs_number || nextCfsNumber,
        category,
        content,
        author_alias: authorAlias.trim() || null,
      },
      { includeFooter: true, includeAlias, footerSettings }
    );
  }, [item, cfsNumber, nextCfsNumber, category, content, authorAlias, includeAlias, footerSettings]);

  const handleCopy = async () => {
    try {
      await copyTextToClipboard(previewText);
      message.success("Đã copy nội dung đăng Facebook!");
    } catch {
      message.error("Không thể copy tự động, hãy bôi đen và copy thủ công.");
    }
  };

  const buildPayload = (overrideStatus = null) => {
    const targetStatus = overrideStatus || status;
    const payload = {
      status: targetStatus,
      category,
      content: content.trim(),
      author_alias: authorAlias.trim() || null,
      admin_notes: adminNotes.trim() || null,
      facebook_post_url: facebookPostUrl.trim() || null,
      scheduled_at:
        targetStatus === "scheduled" && scheduledAt
          ? scheduledAt.toISOString()
          : null,
    };
    if (cfsNumber != null) {
      payload.cfs_number = Number(cfsNumber);
    }
    return payload;
  };

  const save = async (overrideStatus = null) => {
    if (!item) return;
    if (!content.trim()) {
      message.warning("Nội dung confession không được để trống.");
      return;
    }
    const targetStatus = overrideStatus || status;
    if (targetStatus === "scheduled" && (!scheduledAt || !scheduledAt.isAfter(dayjs()))) {
      message.warning("Vui lòng chọn thời gian lên lịch ở tương lai.");
      return;
    }

    setSaving(true);
    try {
      const res = await adminUpdateConfession(item.id, buildPayload(overrideStatus));
      const updated = res?.data?.confession;
      message.success(
        updated?.cfs_number
          ? `Đã lưu (${formatCfsTag(updated.cfs_number)})`
          : "Đã cập nhật confession"
      );
      onSaved();
      onClose();
    } catch (err) {
      const errors = err?.response?.data?.errors;
      const first = errors && Object.values(errors)[0]?.[0];
      message.error(first || errMsg(err, "Cập nhật thất bại"));
    } finally {
      setSaving(false);
    }
  };

  const saveAndPublishFacebook = async () => {
    if (!item) return;
    if (!content.trim()) {
      message.warning("Nội dung confession không được để trống.");
      return;
    }

    setPublishing(true);
    try {
      // Save any edits first so the published post reflects the latest text/category/number.
      await adminUpdateConfession(item.id, buildPayload("approved"));
      const res = await adminPublishConfessionToFacebook(item.id, {
        include_alias: includeAlias,
      });
      const data = res?.data;
      if (data?.publish_error) {
        message.warning(data.message || "Đăng Facebook thất bại.");
      } else {
        message.success(data?.message || "Đã đăng lên fanpage Facebook!");
      }
      onSaved();
      onClose();
    } catch (err) {
      const errors = err?.response?.data?.errors;
      const first = errors && Object.values(errors)[0]?.[0];
      message.error(first || errMsg(err, "Đăng Facebook thất bại"));
    } finally {
      setPublishing(false);
    }
  };

  const busy = saving || publishing;

  return (
    <Modal
      open={!!item}
      title={
        item
          ? item.cfs_number
            ? `${formatCfsTag(item.cfs_number)} (ID #${item.id})`
            : `Confession #${item.id} (Chưa cấp mã)`
          : ""
      }
      onCancel={() => !busy && onClose()}
      width={720}
      destroyOnClose
      footer={[
        <Button key="cancel" disabled={busy} onClick={onClose}>
          Đóng
        </Button>,
        item?.status !== "posted" && (
          <Button
            key="mark-posted"
            icon={<SendOutlined />}
            loading={saving}
            disabled={publishing}
            onClick={() => save("posted")}
          >
            Đánh dấu đã đăng thủ công
          </Button>
        ),
        item?.status !== "posted" && facebookConfigured && (
          <Button
            key="fb-publish"
            icon={<FacebookOutlined />}
            loading={publishing}
            disabled={saving}
            onClick={saveAndPublishFacebook}
          >
            Lưu & Đăng Facebook ngay
          </Button>
        ),
        <Button
          key="save"
          type="primary"
          loading={saving}
          disabled={publishing}
          onClick={() => save()}
        >
          Lưu thay đổi
        </Button>,
      ]}
    >
      {item && (
        <div className="flex flex-col gap-4">
          {item.publish_error && (
            <Alert
              type="error"
              showIcon
              message={`Lỗi tự động đăng Facebook (lần thử: ${item.publish_attempts ?? 0})`}
              description={item.publish_error}
            />
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Trạng thái
              </label>
              <Select
                className="w-full"
                value={status}
                onChange={setStatus}
                options={STATUS_OPTIONS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Chủ đề
              </label>
              <Select
                className="w-full"
                value={category}
                onChange={setCategory}
                options={CATEGORY_OPTIONS}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Số #CBHCFS (để trống = tự cấp #{nextCfsNumber || 1})
              </label>
              <InputNumber
                className="w-full"
                min={1}
                value={cfsNumber}
                onChange={setCfsNumber}
                placeholder={`Tự cấp: ${nextCfsNumber || 1}`}
              />
            </div>
          </div>

          {status === "scheduled" && (
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-neutral-600 dark:bg-neutral-800">
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Thời gian tự động đăng lên Facebook
              </label>
              <DatePicker
                showTime={{ format: "HH:mm" }}
                format="HH:mm DD/MM/YYYY"
                className="w-full"
                value={scheduledAt}
                onChange={setScheduledAt}
                disabledDate={(current) => current && current < dayjs().startOf("day")}
                placeholder="Chọn ngày & giờ đăng"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              Nội dung confession (có thể biên tập lại lỗi chính tả / ẩn tên nhạy cảm)
            </label>
            <Input.TextArea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={5000}
              showCount
            />
          </div>

          {(() => {
            const originalText = item.original_content ?? null;
            if (!originalText) return null;
            const isEditedFromOriginal = originalText.trim() !== (content || "").trim();
            if (isEditedFromOriginal) {
              return (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-700/60 dark:bg-amber-950/30">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-amber-800 dark:text-amber-200">
                        Nội dung gốc người dùng gửi
                      </span>
                      <Tag color="orange" className="mr-0 text-[10px]">
                        Chỉ hiện trong admin · không đăng Facebook
                      </Tag>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        size="small"
                        icon={<CopyOutlined />}
                        onClick={async () => {
                          try {
                            await copyTextToClipboard(originalText);
                            message.success("Đã copy nội dung gốc!");
                          } catch {
                            message.error("Không thể copy tự động.");
                          }
                        }}
                      >
                        Copy bản gốc
                      </Button>
                      <Button
                        size="small"
                        onClick={() => setContent(originalText)}
                      >
                        Khôi phục bản gốc
                      </Button>
                    </div>
                  </div>
                  <pre className="m-0 max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-gray-800 dark:text-gray-200">
                    {originalText}
                  </pre>
                </div>
              );
            }
            return (
              <details className="rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-xs dark:border-neutral-600 dark:bg-neutral-800">
                <summary className="cursor-pointer font-medium text-gray-600 dark:text-gray-300">
                  Nội dung gốc người dùng gửi (chỉ lưu trong admin, không đăng Facebook)
                </summary>
                <pre className="mt-2 mb-0 max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-gray-800 dark:text-gray-200">
                  {originalText}
                </pre>
              </details>
            );
          })()}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Bút danh / thông tin người gửi
              </label>
              <Input
                value={authorAlias}
                onChange={(e) => setAuthorAlias(e.target.value)}
                maxLength={120}
                placeholder="Ẩn danh"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
                Link bài đăng Facebook (tự điền khi đăng tự động)
              </label>
              <Input
                value={facebookPostUrl}
                onChange={(e) => setFacebookPostUrl(e.target.value)}
                placeholder="https://www.facebook.com/cbhyouthonline/posts/..."
              />
            </div>
          </div>

          {item.image_urls?.length > 0 && (
            <div>
              <div className="mb-2 text-xs font-medium text-gray-600 dark:text-gray-300">
                Ảnh đính kèm ({item.image_urls.length}) — tự động đăng kèm khi dùng API Facebook
              </div>
              <Image.PreviewGroup>
                <Space wrap size="middle">
                  {item.image_urls.map((rawUrl, idx) => {
                    const resolved = resolveImageUrl(rawUrl);
                    return (
                      <div key={rawUrl} className="flex flex-col items-center gap-1">
                        <Image
                          src={resolved}
                          width={96}
                          height={96}
                          style={{ objectFit: "cover", borderRadius: 8 }}
                          alt={`Ảnh đính kèm ${idx + 1}`}
                        />
                        <a
                          href={resolved}
                          target="_blank"
                          rel="noreferrer"
                          download
                          className="text-xs"
                        >
                          <DownloadOutlined /> Tải ảnh {idx + 1}
                        </a>
                      </div>
                    );
                  })}
                </Space>
              </Image.PreviewGroup>
            </div>
          )}

          {/* Ready-to-paste Facebook post preview */}
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 dark:border-neutral-600 dark:bg-neutral-800">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                Mẫu bài đăng Facebook
              </span>
              <div className="flex flex-wrap items-center gap-3">
                {authorAlias.trim() && (
                  <Checkbox
                    checked={includeAlias}
                    onChange={(e) => setIncludeAlias(e.target.checked)}
                  >
                    <span className="text-xs">Kèm bút danh</span>
                  </Checkbox>
                )}
                <Link
                  href="/admin/confessions/settings"
                  className="text-xs text-primary-500 hover:text-primary-600 dark:text-[#6bcf60] dark:hover:text-[#86dc7c]"
                >
                  Sửa footer
                </Link>
                <Button size="small" icon={<CopyOutlined />} onClick={handleCopy}>
                  Copy bài mẫu
                </Button>
              </div>
            </div>
            <pre className="m-0 max-h-48 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-gray-800 dark:text-gray-200">
              {previewText}
            </pre>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-300">
              Ghi chú nội bộ / lý do từ chối
            </label>
            <Input.TextArea
              rows={2}
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              maxLength={2000}
              placeholder="Ghi chú cho các quản trị viên khác..."
            />
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-xs dark:border-neutral-600 dark:bg-neutral-800">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-semibold text-gray-700 dark:text-gray-200">
                Device info &amp; Log người gửi
              </span>
              {(item.client_meta || item.user_agent || item.ip_address || item.device_info) && (
                <Button
                  size="small"
                  icon={<CopyOutlined />}
                  onClick={async () => {
                    try {
                      await copyTextToClipboard(
                        JSON.stringify(
                          {
                            user_id: item.user_id ?? null,
                            user: item.user ?? null,
                            platform: item.platform ?? null,
                            ip_address: item.ip_address ?? null,
                            device_info: item.device_info ?? null,
                            user_agent: item.user_agent ?? null,
                            client_meta: item.client_meta ?? null,
                          },
                          null,
                          2
                        )
                      );
                      message.success("Đã copy toàn bộ Device info!");
                    } catch {
                      message.error("Không thể copy tự động.");
                    }
                  }}
                >
                  Copy log
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-1 text-gray-600 dark:text-gray-300">
              <div>
                <span className="font-medium">Tài khoản đăng nhập: </span>
                {item.user_id || item.user ? (
                  <>
                    <UserLink user={item.user} userId={item.user_id} />
                    {(item.user?.profile?.profile_name || item.client_meta?.auth?.profile_name)
                      ? ` (${item.user?.profile?.profile_name || item.client_meta?.auth?.profile_name})`
                      : ""}
                    {item.client_meta?.auth?.class_name ? ` · Lớp ${item.client_meta.auth.class_name}` : ""}
                    {item.user_id ? ` · ID #${item.user_id}` : ""}
                    {item.user?.email ? ` · ${item.user.email}` : ""}
                    {item.client_meta?.auth?.login_method ? ` · qua ${item.client_meta.auth.login_method}` : ""}
                  </>
                ) : (
                  <span className="text-gray-400">Khách (chưa đăng nhập)</span>
                )}
              </div>
              <div>
                <span className="font-medium">Nền tảng: </span>
                {PLATFORM_LABEL[item.platform] || item.platform || "-"}
                {item.client_meta?.server?.cf_ipcountry ? ` · Quốc gia: ${item.client_meta.server.cf_ipcountry}` : ""}
              </div>
              <div>
                <span className="font-medium">Địa chỉ IP: </span>
                <span className="font-mono break-all">{item.ip_address || "-"}</span>
              </div>
              {(item.client_meta?.client?.client_id || item.client_meta?.server?.client_headers?.client_id) && (
                <div>
                  <span className="font-medium">Client ID: </span>
                  <span className="font-mono break-all">
                    {item.client_meta?.client?.client_id || item.client_meta?.server?.client_headers?.client_id}
                  </span>
                </div>
              )}
              {(item.client_meta?.client?.fingerprint || item.client_meta?.server?.client_headers?.fingerprint) && (
                <div>
                  <span className="font-medium">Device Fingerprint: </span>
                  <span className="font-mono">
                    {item.client_meta?.client?.fingerprint || item.client_meta?.server?.client_headers?.fingerprint}
                  </span>
                </div>
              )}
              {item.device_info && (
                <div className="break-all">
                  <span className="font-medium">Thiết bị: </span>
                  {item.device_info}
                </div>
              )}
              {editBehavior && (
                <div className="break-all">
                  <span className="font-medium">Soạn confession: </span>
                  {typeof editBehavior.edit_duration_ms === "number"
                    ? `${(editBehavior.edit_duration_ms / 1000).toFixed(1)}s soạn thực tế`
                    : "-"}
                  {typeof editBehavior.active_typing_ms === "number"
                    ? ` (${(editBehavior.active_typing_ms / 1000).toFixed(1)}s gõ chữ)`
                    : ""}
                  {typeof editBehavior.time_to_first_edit_ms === "number"
                    ? ` · bắt đầu gõ sau ${(editBehavior.time_to_first_edit_ms / 1000).toFixed(1)}s`
                    : ""}
                  {typeof editBehavior.content_keystrokes === "number"
                    ? ` · ${editBehavior.content_keystrokes} lần sửa nội dung`
                    : ""}
                  {editBehavior.content_paste_events
                    ? ` · ${editBehavior.content_paste_events} lần dán (paste)`
                    : ""}
                  {editBehavior.idle_gaps_over_8s
                    ? ` · ${editBehavior.idle_gaps_over_8s} lần ngừng gõ >8s`
                    : ""}
                  {typeof editBehavior.typing_speed_cps === "number"
                    ? ` · ${editBehavior.typing_speed_cps} ký tự/giây`
                    : ""}
                  {editBehavior.category_changes ? ` · đổi chuyên mục ${editBehavior.category_changes} lần` : ""}
                  {editBehavior.agreement_changes
                    ? ` · đổi lựa chọn đồng ý ${editBehavior.agreement_changes} lần`
                    : ""}
                  {editBehavior.app_background_events
                    ? ` · rời app ${editBehavior.app_background_events} lần khi soạn`
                    : ""}
                </div>
              )}
              {item.client_meta?.client?.webgl?.unmasked_renderer && (
                <div className="break-all">
                  <span className="font-medium">GPU / Phần cứng: </span>
                  {item.client_meta.client.webgl.unmasked_renderer}
                  {item.client_meta.client.hardware_concurrency
                    ? ` · ${item.client_meta.client.hardware_concurrency} CPU`
                    : ""}
                  {item.client_meta.client.device_memory
                    ? ` · ${item.client_meta.client.device_memory}GB RAM`
                    : ""}
                  {item.client_meta.client.timezone ? ` · ${item.client_meta.client.timezone}` : ""}
                </div>
              )}
              {Array.isArray(item.client_meta?.client?.account_hints?.saved_accounts) &&
                item.client_meta.client.account_hints.saved_accounts.length > 0 && (
                  <div className="break-all">
                    <span className="font-medium">Tài khoản từng lưu trên thiết bị: </span>
                    {item.client_meta.client.account_hints.saved_accounts
                      .map((a) => `${a.username ? `@${a.username}` : "?"}${a.profile_name ? ` (${a.profile_name})` : ""} (#${a.id ?? "?"})`)
                      .join(", ")}
                  </div>
                )}
              {item.user_agent && (
                <div className="break-all font-mono text-[11px]">
                  <span className="font-sans font-medium">User-Agent: </span>
                  {item.user_agent}
                </div>
              )}
              {item.client_meta && (
                <details className="mt-1">
                  <summary className="cursor-pointer font-medium text-primary-600 dark:text-[#6bcf60]">
                    Xem toàn bộ metadata chi tiết (client &amp; server headers)
                  </summary>
                  <pre className="mt-1.5 max-h-56 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-gray-200 bg-white p-2 font-mono text-[11px] text-gray-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-gray-200">
                    {JSON.stringify(item.client_meta, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
            <span>Gửi lúc: {fmtDate(item.created_at)}</span>
            {item.reviewed_at && (
              <span>
                Cập nhật: {fmtDate(item.reviewed_at)}
                {item.reviewer?.username ? ` bởi ${item.reviewer.username}` : ""}
              </span>
            )}
            {item.scheduled_at && <span>Lịch đăng: {fmtDate(item.scheduled_at)}</span>}
            {item.posted_at && <span>Đăng FB lúc: {fmtDate(item.posted_at)}</span>}
          </div>
        </div>
      )}
    </Modal>
  );
}

function BatchCopyModal({
  open,
  items,
  facebookConfigured,
  footerSettings,
  onClose,
  onDone,
}) {
  const [includeAlias, setIncludeAlias] = useState(true);
  const [marking, setMarking] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const sortedItems = useMemo(() => {
    return [...(items || [])].sort((a, b) => {
      if (a.cfs_number && b.cfs_number) return a.cfs_number - b.cfs_number;
      if (a.cfs_number) return -1;
      if (b.cfs_number) return 1;
      return a.id - b.id;
    });
  }, [items]);

  const unnumberedCount = sortedItems.filter((it) => !it.cfs_number).length;
  const combinedText = useMemo(
    () => formatConfessionBatchForFacebook(sortedItems, { includeAlias, footerSettings }),
    [sortedItems, includeAlias, footerSettings]
  );

  const handleCopy = async () => {
    try {
      await copyTextToClipboard(combinedText);
      message.success(`Đã copy bài tổng hợp (${sortedItems.length} confession)!`);
    } catch {
      message.error("Không thể copy tự động, hãy bôi đen và copy thủ công.");
    }
  };

  const handleMarkAllPosted = async () => {
    setMarking(true);
    try {
      for (const it of sortedItems) {
        if (it.status !== "posted") {
          await adminMarkConfessionPosted(it.id);
        }
      }
      message.success(`Đã đánh dấu ${sortedItems.length} confession là Đã đăng Facebook.`);
      onDone();
      onClose();
    } catch (err) {
      message.error(errMsg(err, "Có lỗi khi cập nhật trạng thái."));
    } finally {
      setMarking(false);
    }
  };

  const handlePublishBatch = async () => {
    setPublishing(true);
    try {
      const res = await adminPublishBatchConfessionsToFacebook({
        ids: sortedItems.map((it) => it.id),
        include_alias: includeAlias,
      });
      message.success(
        res?.data?.message || `Đã đăng gộp ${sortedItems.length} confession lên Facebook!`
      );
      onDone();
      onClose();
    } catch (err) {
      message.error(errMsg(err, "Đăng gộp lên Facebook thất bại."));
    } finally {
      setPublishing(false);
    }
  };

  const busy = marking || publishing;

  return (
    <Modal
      open={open}
      title={`Bài tổng hợp (${sortedItems.length} confession)`}
      onCancel={() => !busy && onClose()}
      width={720}
      footer={[
        <Button key="close" disabled={busy} onClick={onClose}>
          Đóng
        </Button>,
        <Button
          key="mark-posted"
          icon={<SendOutlined />}
          loading={marking}
          disabled={publishing}
          onClick={handleMarkAllPosted}
        >
          Đánh dấu đã đăng thủ công
        </Button>,
        <Button key="copy" icon={<CopyOutlined />} disabled={busy} onClick={handleCopy}>
          Copy nội dung
        </Button>,
        facebookConfigured && (
          <Button
            key="publish-batch"
            type="primary"
            icon={<FacebookOutlined />}
            loading={publishing}
            disabled={marking}
            onClick={handlePublishBatch}
          >
            Đăng gộp lên Facebook ngay
          </Button>
        ),
      ]}
    >
      <div className="flex flex-col gap-3">
        {unnumberedCount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            Có {unnumberedCount} bài chưa được duyệt nên chưa có mã #CBHCFS (hiện là #CBHCFS?). Nếu dùng &ldquo;Đăng gộp lên Facebook ngay&rdquo;, hệ thống sẽ tự động cấp số trước khi đăng.
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Checkbox
            checked={includeAlias}
            onChange={(e) => setIncludeAlias(e.target.checked)}
          >
            <span className="text-sm">Hiển thị bút danh (nếu người gửi có điền)</span>
          </Checkbox>
          <div className="flex items-center gap-3">
            <Link
              href="/admin/confessions/settings"
              className="text-xs text-primary-500 hover:text-primary-600 dark:text-[#6bcf60] dark:hover:text-[#86dc7c]"
            >
              Sửa footer
            </Link>
            <a
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              rel="noreferrer"
              className="text-xs"
            >
              Mở fanpage Facebook <ExportOutlined />
            </a>
          </div>
        </div>
        <Input.TextArea
          readOnly
          value={combinedText}
          rows={14}
          className="font-sans text-sm"
        />
      </div>
    </Modal>
  );
}

export default function AdminConfessionsPage() {
  const tableRef = useRef();
  const [stats, setStats] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null); // { item, mode }
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [selectedRows, setSelectedRows] = useState([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const facebookConfigured = Boolean(stats?.facebook_configured);
  const footerSettings = stats?.facebook_footer_settings || null;

  const loadStats = () =>
    adminGetConfessionStats()
      .then((res) => setStats(res.data))
      .catch(() => {});

  useEffect(() => {
    loadStats();
  }, []);

  const reload = () => {
    tableRef.current?.reload();
    loadStats();
    setSelectedRowKeys([]);
    setSelectedRows([]);
  };

  const handlePublishNow = async (record) => {
    setBusyId(record.id);
    try {
      const res = await adminPublishConfessionToFacebook(record.id);
      const data = res?.data;
      if (data?.publish_error) {
        message.warning(data.message || "Đăng Facebook thất bại.");
      } else {
        message.success(data?.message || "Đã đăng lên fanpage Facebook!");
      }
      reload();
    } catch (err) {
      message.error(errMsg(err, "Đăng Facebook thất bại"));
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickCopy = async (record) => {
    try {
      const text = formatConfessionForFacebook(record, {
        includeFooter: true,
        includeAlias: true,
        footerSettings,
      });
      await copyTextToClipboard(text);
      message.success(
        record.cfs_number
          ? `Đã copy ${formatCfsTag(record.cfs_number)} để dán lên Facebook!`
          : "Đã copy nội dung confession!"
      );
    } catch {
      message.error("Không thể copy vào bộ nhớ tạm.");
    }
  };

  const handleDelete = async (id) => {
    try {
      await adminDeleteConfession(id);
      message.success("Đã xóa confession");
      reload();
    } catch (err) {
      message.error(errMsg(err, "Xóa thất bại"));
    }
  };

  const columns = [
    {
      title: "Mã",
      dataIndex: "cfs_number",
      width: 120,
      render: (num, r) => (
        <div>
          {num ? (
            <Tag color="green" className="font-semibold">
              {formatCfsTag(num)}
            </Tag>
          ) : (
            <Tag>Chưa cấp</Tag>
          )}
          <div className="mt-0.5 text-[11px] text-gray-400">ID #{r.id}</div>
        </div>
      ),
    },
    {
      title: "Chủ đề",
      dataIndex: "category",
      width: 130,
      render: (v) => {
        const cat = CATEGORY_MAP[v];
        return <Tag color={cat?.tagColor || "default"}>{cat?.label || v}</Tag>;
      },
    },
    {
      title: "Nội dung",
      dataIndex: "content",
      render: (v, r) => {
        const isEdited =
          Boolean(r.original_content) &&
          r.original_content.trim() !== (v || "").trim();
        return (
          <button
            type="button"
            className="max-w-[360px] text-left"
            onClick={() => setSelectedItem(r)}
          >
            <div className="line-clamp-2 whitespace-pre-wrap text-sm">{v}</div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {isEdited && (
                <Tooltip title={`Bản gốc: ${r.original_content}`}>
                  <Tag color="orange" className="mr-0 text-[10px]">
                    Đã biên tập
                  </Tag>
                </Tooltip>
              )}
              {r.image_urls?.length > 0 && (
                <span className="text-xs text-gray-400">
                  {r.image_urls.length} ảnh đính kèm
                </span>
              )}
            </div>
          </button>
        );
      },
    },
    {
      title: "Người gửi",
      dataIndex: "author_alias",
      width: 150,
      render: (v, r) => {
        const hasUser = Boolean(r.user_id || r.user);
        const profileName = r.user?.profile?.profile_name || r.client_meta?.auth?.profile_name;
        return (
          <div className="flex flex-col gap-0.5 text-xs">
            {v ? (
              <span className="inline-block max-w-[140px] truncate" title={v}>
                {v}
              </span>
            ) : (
              <div>
                <Tag>Ẩn danh</Tag>
              </div>
            )}
            {hasUser && (
              <div className="truncate text-[11px] text-blue-600 dark:text-blue-400">
                <span className="text-gray-400 dark:text-gray-500">TK: </span>
                <UserLink user={r.user} userId={r.user_id} />
                {profileName ? (
                  <span className="text-gray-500 dark:text-gray-400"> ({profileName})</span>
                ) : null}
              </div>
            )}
          </div>
        );
      },
    },
    {
      title: "Device info",
      key: "device_info",
      width: 260,
      render: (_, r) => (
        <button type="button" className="text-left" onClick={() => setSelectedItem(r)}>
          <ConfessionDeviceSummary item={r} />
        </button>
      ),
    },
    {
      title: "Trạng thái",
      dataIndex: "status",
      width: 180,
      render: (v, r) => {
        const meta = CONFESSION_STATUSES[v] || { label: v, color: "default" };
        return (
          <div className="flex flex-col gap-1">
            <Tag color={meta.color} className="w-fit">
              {meta.label}
            </Tag>
            {v === "scheduled" && r.scheduled_at && (
              <span className="text-[11px] text-purple-600 dark:text-purple-300">
                <ClockCircleOutlined /> {dayjs(r.scheduled_at).format("HH:mm DD/MM/YYYY")}
              </span>
            )}
            {r.publish_error && (
              <Tooltip title={r.publish_error}>
                <span className="cursor-help text-[11px] text-red-500">
                  <ExclamationCircleOutlined /> Lỗi đăng FB (bấm Xem)
                </span>
              </Tooltip>
            )}
            {r.facebook_post_url && (
              <a
                href={r.facebook_post_url}
                target="_blank"
                rel="noreferrer"
                className="text-xs"
              >
                Xem bài FB <ExportOutlined />
              </a>
            )}
          </div>
        );
      },
    },
    { title: "Gửi lúc", dataIndex: "created_at", render: fmtDate, width: 150 },
    {
      title: "",
      key: "actions",
      fixed: "right",
      render: (_, r) => (
        <Space size="small">
          {r.status === "pending" && (
            <Button
              size="small"
              type="primary"
              icon={<CheckOutlined />}
              onClick={() => setApproveTarget({ item: r, mode: null })}
            >
              Duyệt
            </Button>
          )}
          {(r.status === "approved" || r.status === "scheduled") && (
            <>
              {facebookConfigured && (
                <Popconfirm
                  title={`Đăng ngay ${formatCfsTag(r.cfs_number)} lên fanpage Facebook?`}
                  okText="Đăng ngay"
                  cancelText="Hủy"
                  onConfirm={() => handlePublishNow(r)}
                >
                  <Button
                    size="small"
                    type="primary"
                    icon={<FacebookOutlined />}
                    loading={busyId === r.id}
                  >
                    Đăng FB
                  </Button>
                </Popconfirm>
              )}
              <Tooltip title={r.status === "scheduled" ? "Đổi lịch đăng" : "Lên lịch đăng Facebook"}>
                <Button
                  size="small"
                  icon={<ClockCircleOutlined />}
                  onClick={() => setApproveTarget({ item: r, mode: "schedule" })}
                >
                  {r.status === "scheduled" ? "Đổi lịch" : "Lên lịch"}
                </Button>
              </Tooltip>
            </>
          )}
          <Tooltip title="Copy nội dung định dạng sẵn để đăng Facebook">
            <Button size="small" icon={<CopyOutlined />} onClick={() => handleQuickCopy(r)} />
          </Tooltip>
          <Button size="small" onClick={() => setSelectedItem(r)}>
            Xem
          </Button>
          <Popconfirm
            title="Xóa confession này?"
            okText="Xóa"
            okButtonProps={{ danger: true }}
            cancelText="Hủy"
            onConfirm={() => handleDelete(r.id)}
          >
            <Button size="small" danger>
              Xóa
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      {stats && (
        <div className="mx-auto w-full max-w-[1280px] space-y-4 px-4 pt-6 sm:px-6">
          {facebookConfigured ? (
            <Alert
              type="success"
              showIcon
              icon={<FacebookOutlined />}
              message="Đã kết nối Facebook Page API — hỗ trợ duyệt đăng ngay & tự động đăng theo lịch"
            />
          ) : (
            <Alert
              type="info"
              showIcon
              icon={<FacebookOutlined />}
              message="Đăng tự động lên Facebook Page chưa được kích hoạt"
              description="Để bật tự động đăng khi duyệt và đăng theo lịch, hãy cấu hình FACEBOOK_PAGE_ID & FACEBOOK_PAGE_ACCESS_TOKEN trong .env của Laravel API và bật cron `php artisan schedule:run` mỗi phút."
            />
          )}

          <Row gutter={[16, 16]}>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Tổng số" value={stats.total} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Chờ duyệt" value={stats.by_status?.pending ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Đã duyệt" value={stats.by_status?.approved ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Đã lên lịch" value={stats.by_status?.scheduled ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic title="Đã đăng FB" value={stats.by_status?.posted ?? 0} />
              </Card>
            </Col>
            <Col xs={12} sm={8} md={4}>
              <Card size="small">
                <Statistic
                  title="Mã tiếp theo"
                  value={formatCfsTag(stats.next_cfs_number || 1)}
                />
              </Card>
            </Col>
          </Row>
        </div>
      )}

      <ResourceTable
        ref={tableRef}
        title="Quản lý CBH Confession"
        fetcher={adminGetConfessions}
        columns={columns}
        extra={
          <Space wrap>
            {selectedRows.length > 0 && (
              <Button
                type="primary"
                icon={facebookConfigured ? <FacebookOutlined /> : <CopyOutlined />}
                onClick={() => setBatchOpen(true)}
              >
                {facebookConfigured
                  ? `Đăng gộp / Copy (${selectedRows.length})`
                  : `Copy bài tổng hợp (${selectedRows.length})`}
              </Button>
            )}
            <Button
              href="/confession"
              target="_blank"
              icon={<ExportOutlined />}
            >
              Trang gửi CFS
            </Button>
            <Button
              href={FACEBOOK_PAGE_URL}
              target="_blank"
              icon={<ExportOutlined />}
            >
              Fanpage Facebook
            </Button>
            <Link href="/admin/confessions/settings">
              <Button icon={<SettingOutlined />}>Cài đặt footer</Button>
            </Link>
          </Space>
        }
        rowSelection={{
          selectedRowKeys,
          onChange: (keys, rows) => {
            setSelectedRowKeys(keys);
            setSelectedRows(rows);
          },
        }}
        filters={[
          { key: "search", type: "search", placeholder: "Tìm nội dung, bút danh, IP, thiết bị, username, #CBHCFS..." },
          { key: "status", type: "select", placeholder: "Trạng thái", options: STATUS_OPTIONS },
          { key: "category", type: "select", placeholder: "Chủ đề", options: CATEGORY_OPTIONS },
        ]}
        defaultFilters={{ status: "pending" }}
      />

      <ApproveScheduleModal
        item={approveTarget?.item || null}
        initialMode={approveTarget?.mode || null}
        facebookConfigured={facebookConfigured}
        nextCfsNumber={stats?.next_cfs_number || 1}
        onClose={() => setApproveTarget(null)}
        onDone={reload}
      />

      <ReviewModal
        item={selectedItem}
        nextCfsNumber={stats?.next_cfs_number || 1}
        facebookConfigured={facebookConfigured}
        footerSettings={footerSettings}
        onClose={() => setSelectedItem(null)}
        onSaved={reload}
      />

      <BatchCopyModal
        open={batchOpen}
        items={selectedRows}
        facebookConfigured={facebookConfigured}
        footerSettings={footerSettings}
        onClose={() => setBatchOpen(false)}
        onDone={reload}
      />
    </>
  );
}
